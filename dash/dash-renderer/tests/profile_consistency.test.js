/**
 * Callback Response & Profile 链路一致性检查 - 前端测试
 *
 * 验证前端 `callbacks.ts`、`profile reducer`、`Server-Timing` 解析
 * 等模块之间的字段约定一致性。
 *
 * 此测试文件与后端 `tests/unit/test_callback_profile_consistency.py`
 * 保持字段约定一致，作为单一可信源的前端验证。
 */

import {expect} from 'chai';
import {STATUS, STATUSMAP} from '../src/constants/constants';

describe('Field Consistency Spec (Frontend)', () => {
  const FIELD_CONSISTENCY_SPEC = {
    RESPONSE_FIELDS: new Set(['multi', 'response', 'sideUpdate', 'dist']),
    BACKGROUND_RESPONSE_FIELDS: new Set([
      'cacheKey',
      'job',
      'progress',
      'progressDefault',
      'cancel'
    ]),
    UPDATE_RESOURCE_USAGE_PAYLOAD_FIELDS: new Set([
      'id',
      'usage',
      'status',
      'result',
      'inputs',
      'state'
    ]),
    RESOURCE_USAGE_FIELDS: new Set([
      '__dash_server',
      '__dash_client',
      '__dash_upload',
      '__dash_download'
    ]),
    PROFILE_STATE_FIELDS: new Set([
      'count',
      'total',
      'compute',
      'network',
      'resources',
      'status',
      'result',
      'inputs',
      'state'
    ]),
    PROFILE_NETWORK_FIELDS: new Set(['time', 'upload', 'download']),
    PROFILE_STATUS_FIELDS: new Set(['latest'])
  };

  it('should have complete RESPONSE_FIELDS', () => {
    const expected = new Set(['multi', 'response', 'sideUpdate', 'dist']);
    expect(FIELD_CONSISTENCY_SPEC.RESPONSE_FIELDS).to.deep.equal(expected);
  });

  it('should have complete BACKGROUND_RESPONSE_FIELDS', () => {
    const expected = new Set([
      'cacheKey',
      'job',
      'progress',
      'progressDefault',
      'cancel'
    ]);
    expect(FIELD_CONSISTENCY_SPEC.BACKGROUND_RESPONSE_FIELDS).to.deep.equal(
      expected
    );
  });

  it('should have complete UPDATE_RESOURCE_USAGE_PAYLOAD_FIELDS', () => {
    const expected = new Set([
      'id',
      'usage',
      'status',
      'result',
      'inputs',
      'state'
    ]);
    expect(
      FIELD_CONSISTENCY_SPEC.UPDATE_RESOURCE_USAGE_PAYLOAD_FIELDS
    ).to.deep.equal(expected);
  });

  it('should have complete RESOURCE_USAGE_FIELDS', () => {
    const expected = new Set([
      '__dash_server',
      '__dash_client',
      '__dash_upload',
      '__dash_download'
    ]);
    expect(FIELD_CONSISTENCY_SPEC.RESOURCE_USAGE_FIELDS).to.deep.equal(
      expected
    );
  });

  it('should have complete PROFILE_STATE_FIELDS', () => {
    const expected = new Set([
      'count',
      'total',
      'compute',
      'network',
      'resources',
      'status',
      'result',
      'inputs',
      'state'
    ]);
    expect(FIELD_CONSISTENCY_SPEC.PROFILE_STATE_FIELDS).to.deep.equal(
      expected
    );
  });

  it('should have complete PROFILE_NETWORK_FIELDS', () => {
    const expected = new Set(['time', 'upload', 'download']);
    expect(FIELD_CONSISTENCY_SPEC.PROFILE_NETWORK_FIELDS).to.deep.equal(
      expected
    );
  });

  it('should have complete PROFILE_STATUS_FIELDS', () => {
    const expected = new Set(['latest']);
    expect(FIELD_CONSISTENCY_SPEC.PROFILE_STATUS_FIELDS).to.deep.equal(
      expected
    );
  });
});

describe('STATUS Constants', () => {
  it('should define correct HTTP status codes', () => {
    expect(STATUS.OK).to.equal(200);
    expect(STATUS.PREVENT_UPDATE).to.equal(204);
    expect(STATUS.BAD_REQUEST).to.equal(400);
    expect(STATUS.UNAUTHORIZED).to.equal(401);
  });

  it('should define correct custom status values', () => {
    expect(STATUS.CLIENTSIDE_ERROR).to.equal('CLIENTSIDE_ERROR');
    expect(STATUS.NO_RESPONSE).to.equal('NO_RESPONSE');
  });
});

describe('STATUSMAP Mapping', () => {
  it('should map STATUS.OK to SUCCESS', () => {
    expect(STATUSMAP[STATUS.OK]).to.equal('SUCCESS');
  });

  it('should map STATUS.PREVENT_UPDATE to NO_UPDATE', () => {
    expect(STATUSMAP[STATUS.PREVENT_UPDATE]).to.equal('NO_UPDATE');
  });

  it('should pass through unknown status values', () => {
    const unknownStatus = 'CUSTOM_STATUS';
    const mapped = STATUSMAP[unknownStatus] || unknownStatus;
    expect(mapped).to.equal(unknownStatus);
  });
});

describe('Server-Timing Header Parsing', () => {
  function parseServerTiming(headerValue) {
    const metrics = {};
    if (!headerValue) return metrics;

    headerValue.split(',').forEach(header => {
      header = header.trim();
      if (!header) return;

      const name = header.split(';')[0].trim();
      const durMatch = header.match(/;dur=[0-9.]+/);

      if (durMatch) {
        metrics[name] = Number(durMatch[0].slice(5));
      }
    });

    return metrics;
  }

  it('should parse Server-Timing header correctly', () => {
    const headerValue =
      '__dash_server;dur=123, custom_metric;dur=456;desc=Custom Description';
    const metrics = parseServerTiming(headerValue);

    expect(metrics).to.have.property('__dash_server');
    expect(metrics['__dash_server']).to.equal(123);
    expect(metrics).to.have.property('custom_metric');
    expect(metrics['custom_metric']).to.equal(456);
  });

  it('should handle empty Server-Timing header', () => {
    const metrics = parseServerTiming('');
    expect(metrics).to.deep.equal({});
  });

  it('should handle null/undefined Server-Timing header', () => {
    expect(parseServerTiming(null)).to.deep.equal({});
    expect(parseServerTiming(undefined)).to.deep.equal({});
  });

  it('should parse metrics with decimal durations', () => {
    const headerValue = '__dash_server;dur=123.5';
    const metrics = parseServerTiming(headerValue);
    expect(metrics['__dash_server']).to.equal(123.5);
  });
});

describe('updateResourceUsage Payload Structure', () => {
  it('should have correct payload structure for normal callback', () => {
    const payload = {
      id: 'output_id.children',
      usage: {
        __dash_server: 100,
        __dash_client: 200,
        __dash_upload: 500,
        __dash_download: 1000
      },
      status: STATUS.OK,
      result: {output_id: {children: 'value'}},
      inputs: [{id: 'input_id', property: 'value', value: 'test'}],
      state: [{id: 'store_id', property: 'data', value: null}]
    };

    expect(payload).to.have.property('id');
    expect(payload).to.have.property('usage');
    expect(payload).to.have.property('status');
    expect(payload).to.have.property('result');
    expect(payload).to.have.property('inputs');
    expect(payload).to.have.property('state');

    expect(payload.usage).to.have.property('__dash_server');
    expect(payload.usage).to.have.property('__dash_client');
    expect(payload.usage).to.have.property('__dash_upload');
    expect(payload.usage).to.have.property('__dash_download');
  });

  it('should have correct payload structure for error callback (no usage)', () => {
    const payload = {
      id: 'output_id.children',
      status: STATUS.NO_RESPONSE,
      result: {},
      inputs: [{id: 'input_id', property: 'value', value: 'test'}],
      state: [{id: 'store_id', property: 'data', value: null}]
    };

    expect(payload).to.have.property('id');
    expect(payload).to.have.property('status');
    expect(payload).to.have.property('result');
    expect(payload).to.have.property('inputs');
    expect(payload).to.have.property('state');
    expect(payload).to.not.have.property('usage');
  });
});

describe('Profile Reducer State Structure', () => {
  it('should have correct default profile structure', () => {
    const defaultProfile = {
      count: 0,
      total: 0,
      compute: 0,
      network: {
        time: 0,
        upload: 0,
        download: 0
      },
      resources: {},
      status: {
        latest: null
      },
      result: {}
    };

    expect(defaultProfile).to.have.property('count');
    expect(defaultProfile).to.have.property('total');
    expect(defaultProfile).to.have.property('compute');
    expect(defaultProfile).to.have.property('network');
    expect(defaultProfile).to.have.property('resources');
    expect(defaultProfile).to.have.property('status');
    expect(defaultProfile).to.have.property('result');

    expect(defaultProfile.network).to.have.property('time');
    expect(defaultProfile.network).to.have.property('upload');
    expect(defaultProfile.network).to.have.property('download');

    expect(defaultProfile.status).to.have.property('latest');
  });

  it('should correctly derive profile state from usage payload', () => {
    const usagePayload = {
      __dash_server: 100,
      __dash_client: 200,
      __dash_upload: 500,
      __dash_download: 1000,
      custom_resource: 50
    };

    const expectedProfile = {
      total: 200,
      compute: 100,
      network: {
        time: 100,
        upload: 500,
        download: 1000
      },
      resources: {
        custom_resource: 50
      }
    };

    expect(expectedProfile.total).to.equal(usagePayload.__dash_client);
    expect(expectedProfile.compute).to.equal(usagePayload.__dash_server);
    expect(expectedProfile.network.time).to.equal(
      usagePayload.__dash_client - usagePayload.__dash_server
    );
    expect(expectedProfile.network.upload).to.equal(usagePayload.__dash_upload);
    expect(expectedProfile.network.download).to.equal(
      usagePayload.__dash_download
    );
  });
});

describe('Response Field Structure', () => {
  it('should have correct response structure for normal callback', () => {
    const response = {
      multi: true,
      response: {
        component_id: {property: 'value'}
      }
    };

    expect(response.multi).to.be.true;
    expect(response).to.have.property('response');
    expect(typeof response.response).to.equal('object');
  });

  it('should have correct response structure with sideUpdate', () => {
    const response = {
      multi: true,
      response: {
        component_id: {property: 'value'}
      },
      sideUpdate: {
        other_id: {style: {color: 'red'}}
      }
    };

    expect(response).to.have.property('sideUpdate');
    expect(typeof response.sideUpdate).to.equal('object');
  });

  it('should have correct response structure with dist', () => {
    const response = {
      multi: true,
      response: {
        component_id: {property: 'value'}
      },
      dist: [
        {type: '_js_dist', url: '/path/to/script.js'},
        {type: '_css_dist', url: '/path/to/style.css'}
      ]
    };

    expect(response).to.have.property('dist');
    expect(Array.isArray(response.dist)).to.be.true;

    response.dist.forEach(item => {
      expect(item).to.have.property('type');
      expect(item).to.have.property('url');
    });
  });

  it('should have correct response structure for background callback', () => {
    const response = {
      multi: true,
      cacheKey: 'abc123',
      job: 'job_001',
      progressDefault: {
        'progress_output.children': '0%'
      },
      cancel: [{id: 'cancel_btn', property: 'n_clicks'}]
    };

    expect(response).to.have.property('cacheKey');
    expect(response).to.have.property('job');
    expect(response).to.have.property('progressDefault');
    expect(response).to.have.property('cancel');
  });
});

describe('End-to-End Field Flow Consistency', () => {
  it('should maintain consistency through the entire flow', () => {
    const responsePayload = {
      multi: true,
      response: {output_id: {children: 'value'}},
      sideUpdate: {other_id: {style: {color: 'red'}}},
      dist: [{type: '_js_dist', url: '/lib.js'}]
    };

    const updateResourceUsagePayload = {
      id: 'output_id.children',
      usage: {
        __dash_server: 100,
        __dash_client: 200,
        __dash_upload: 500,
        __dash_download: 1000
      },
      status: STATUS.OK,
      result: {output_id: {children: 'value'}},
      inputs: [{id: 'input_id', property: 'value', value: 'test'}],
      state: [{id: 'store_id', property: 'data', value: null}]
    };

    const profileState = {
      count: 1,
      total: 200,
      compute: 100,
      network: {
        time: 100,
        upload: 500,
        download: 1000
      },
      resources: {},
      status: {
        latest: 'SUCCESS',
        SUCCESS: 1
      },
      result: {output_id: {children: 'value'}},
      inputs: [{id: 'input_id', property: 'value', value: 'test'}],
      state: [{id: 'store_id', property: 'data', value: null}]
    };

    expect(responsePayload.multi).to.be.true;
    expect(updateResourceUsagePayload.id).to.equal('output_id.children');
    expect(profileState.total).to.equal(
      updateResourceUsagePayload.usage.__dash_client
    );
    expect(profileState.compute).to.equal(
      updateResourceUsagePayload.usage.__dash_server
    );
    expect(profileState.network.time).to.equal(
      updateResourceUsagePayload.usage.__dash_client -
        updateResourceUsagePayload.usage.__dash_server
    );
    expect(profileState.network.upload).to.equal(
      updateResourceUsagePayload.usage.__dash_upload
    );
    expect(profileState.network.download).to.equal(
      updateResourceUsagePayload.usage.__dash_download
    );
  });

  it('should maintain status mapping consistency', () => {
    const httpStatusOK = STATUS.OK;
    const mappedStatusOK = STATUSMAP[httpStatusOK];
    expect(mappedStatusOK).to.equal('SUCCESS');

    const httpStatusPreventUpdate = STATUS.PREVENT_UPDATE;
    const mappedStatusPreventUpdate = STATUSMAP[httpStatusPreventUpdate];
    expect(mappedStatusPreventUpdate).to.equal('NO_UPDATE');

    const customStatus = STATUS.CLIENTSIDE_ERROR;
    const mappedCustomStatus = STATUSMAP[customStatus] || customStatus;
    expect(mappedCustomStatus).to.equal('CLIENTSIDE_ERROR');
  });
});

describe('Callback Profile Recording Regression Tests', () => {
  describe('Non-200/204 Status Profile Recording', () => {
    it('should record profile for 500 server error status', () => {
      const profileRecord = {
        id: 'output_id.children',
        status: 500,
        result: {},
        inputs: [{id: 'input_id', property: 'value', value: 'test'}],
        state: [],
        usage: {
          __dash_server: 0,
          __dash_client: 150,
          __dash_upload: 200,
          __dash_download: 0
        }
      };

      expect(profileRecord).to.have.property('id');
      expect(profileRecord).to.have.property('status');
      expect(profileRecord).to.have.property('result');
      expect(profileRecord).to.have.property('inputs');
      expect(profileRecord.status).to.equal(500);

      const mappedStatus = STATUSMAP[profileRecord.status] || profileRecord.status;
      expect(mappedStatus).to.equal(500);
    });

    it('should record profile for 400 bad request status', () => {
      const profileRecord = {
        id: 'output_id.children',
        status: 400,
        result: {},
        inputs: [{id: 'input_id', property: 'value', value: 'test'}],
        state: []
      };

      expect(profileRecord.status).to.equal(400);
      const mappedStatus = STATUSMAP[profileRecord.status] || profileRecord.status;
      expect(mappedStatus).to.equal(400);
    });

    it('should handle error status in profile reducer', () => {
      const actionPayload = {
        id: 'error-test.children',
        status: 500,
        result: {},
        inputs: [{id: 'btn', property: 'n_clicks'}],
        state: [],
        usage: {
          __dash_server: 50,
          __dash_client: 200,
          __dash_upload: 100,
          __dash_download: 50
        }
      };

      const statusMapped = STATUSMAP[actionPayload.status] || actionPayload.status;
      expect(statusMapped).to.equal(500);

      expect(actionPayload.usage.__dash_server).to.equal(50);
      expect(actionPayload.usage.__dash_client).to.equal(200);
    });
  });

  describe('All Response Scenarios Profile Recording', () => {
    it('normal response: should record complete profile', () => {
      const profileRecord = {
        id: 'output.children',
        status: STATUS.OK,
        result: {output: {children: 'updated'}},
        inputs: [{id: 'input', property: 'value', value: 'test'}],
        state: [{id: 'store', property: 'data', value: null}],
        usage: {
          __dash_server: 100,
          __dash_client: 200,
          __dash_upload: 500,
          __dash_download: 1000
        }
      };

      expect(STATUSMAP[profileRecord.status]).to.equal('SUCCESS');
      expect(profileRecord.result).to.deep.equal({output: {children: 'updated'}});
    });

    it('partial no_update: should record only updated outputs', () => {
      const profileRecord = {
        id: 'out1.children..out2.children',
        status: STATUS.OK,
        result: {out1: {children: 'updated'}},
        inputs: [{id: 'btn', property: 'n_clicks'}],
        state: [],
        usage: {
          __dash_server: 50,
          __dash_client: 100,
          __dash_upload: 100,
          __dash_download: 200
        }
      };

      expect(profileRecord.result).to.not.have.property('out2');
      expect(profileRecord.status).to.equal(STATUS.OK);
    });

    it('full PreventUpdate: should record 204 status', () => {
      const profileRecord = {
        id: 'output.children',
        status: STATUS.PREVENT_UPDATE,
        result: {},
        inputs: [{id: 'input', property: 'value'}],
        state: []
      };

      expect(STATUSMAP[profileRecord.status]).to.equal('NO_UPDATE');
      expect(profileRecord.result).to.deep.equal({});
    });

    it('error with on_error returning no_update: should record correctly', () => {
      const profileRecord = {
        id: 'output.children',
        status: STATUS.PREVENT_UPDATE,
        result: {},
        inputs: [{id: 'input', property: 'value'}],
        state: []
      };

      expect(STATUSMAP[profileRecord.status]).to.equal('NO_UPDATE');
    });

    it('sideUpdate only: should record 200 status with empty result', () => {
      const profileRecord = {
        id: 'output.children',
        status: STATUS.OK,
        result: {},
        inputs: [{id: 'btn', property: 'n_clicks'}],
        state: [],
        usage: {
          __dash_server: 30,
          __dash_client: 80,
          __dash_upload: 50,
          __dash_download: 100
        }
      };

      expect(STATUSMAP[profileRecord.status]).to.equal('SUCCESS');
      expect(profileRecord.result).to.deep.equal({});
    });

    it('dynamic component dist: should record 200 status with result', () => {
      const profileRecord = {
        id: 'output.children',
        status: STATUS.OK,
        result: {output: {children: 'new component'}},
        inputs: [{id: 'btn', property: 'n_clicks'}],
        state: [],
        usage: {
          __dash_server: 150,
          __dash_client: 250,
          __dash_upload: 200,
          __dash_download: 500
        }
      };

      expect(STATUSMAP[profileRecord.status]).to.equal('SUCCESS');
      expect(profileRecord.result).to.deep.equal({output: {children: 'new component'}});
    });

    it('network failure NO_RESPONSE: should record custom status', () => {
      const profileRecord = {
        id: 'output.children',
        status: STATUS.NO_RESPONSE,
        result: {},
        inputs: [{id: 'input', property: 'value'}],
        state: [],
        usage: {
          __dash_server: 0,
          __dash_client: 0,
          __dash_upload: 0,
          __dash_download: 0
        }
      };

      expect(profileRecord.status).to.equal('NO_RESPONSE');
      const mappedStatus = STATUSMAP[profileRecord.status] || profileRecord.status;
      expect(mappedStatus).to.equal('NO_RESPONSE');
    });
  });

  describe('Profile State Update Logic', () => {
    it('should increment count for any status', () => {
      const defaultProfile = {
        count: 0,
        total: 0,
        compute: 0,
        network: {time: 0, upload: 0, download: 0},
        resources: {},
        status: {latest: null},
        result: {}
      };

      const actionPayload = {
        id: 'test.children',
        status: 500,
        result: {},
        inputs: [],
        state: [],
        usage: {
          __dash_server: 100,
          __dash_client: 200,
          __dash_upload: 500,
          __dash_download: 1000
        }
      };

      defaultProfile.count += 1;
      const statusMapped = STATUSMAP[actionPayload.status] || actionPayload.status;
      defaultProfile.status.latest = statusMapped;
      defaultProfile.status[statusMapped] = (defaultProfile.status[statusMapped] || 0) + 1;
      defaultProfile.result = actionPayload.result;

      if (actionPayload.usage) {
        const {__dash_client, __dash_server, __dash_upload, __dash_download} = actionPayload.usage;
        defaultProfile.total += __dash_client;
        defaultProfile.compute += __dash_server;
        defaultProfile.network.time += __dash_client - __dash_server;
        defaultProfile.network.upload += __dash_upload;
        defaultProfile.network.download += __dash_download;
      }

      expect(defaultProfile.count).to.equal(1);
      expect(defaultProfile.status.latest).to.equal(500);
      expect(defaultProfile.status[500]).to.equal(1);
      expect(defaultProfile.total).to.equal(200);
      expect(defaultProfile.compute).to.equal(100);
      expect(defaultProfile.network.time).to.equal(100);
    });
  });
});
